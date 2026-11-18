import { z } from 'zod'
import type { LedgerRow } from '../lib/seoFacts'

// The contract between the facts half and the design half of the pitch
// pipeline. Every stage reads and writes only these shapes. Do not change it
// from inside a task card; ask when a field is missing.

// ---------- provenance ----------

export const SourceKind = z.enum(['google', 'jsonld', 'page', 'ai'])
export type SourceKind = z.infer<typeof SourceKind>

// Reconcile order when two sources disagree: google > jsonld > page > ai.
export const SOURCE_ORDER: readonly SourceKind[] = ['google', 'jsonld', 'page', 'ai']

export interface Sourced<T> { value: T; source: SourceKind; quote?: string; url?: string }

export const sourced = <S extends z.ZodTypeAny>(value: S) =>
  z.object({ value, source: SourceKind, quote: z.string().min(1).optional(), url: z.string().url().optional() }).strict()

// Anything that came from a model must carry the quote that proves it.
export const quoted = <S extends z.ZodTypeAny>(value: S) =>
  z.object({ value, quote: z.string().min(1), url: z.string().url() }).strict()

// ---------- stage A: fetched pages ----------

export const PageKind = z.enum(['home', 'services', 'about', 'contact', 'reviews', 'gallery', 'areas', 'other'])
export const PageStatus = z.enum(['ok', 'blocked', 'needs-js', 'error'])
export const BlockTag = z.enum(['nav', 'header', 'main', 'footer'])

export const TextBlock = z.object({ tag: BlockTag, text: z.string() }).strict()
export const PageLink = z.object({ href: z.string(), text: z.string(), tag: BlockTag }).strict()
export const PageImage = z.object({ src: z.string(), alt: z.string(), nearestHeading: z.string().nullable(), tag: BlockTag }).strict()

export const CleanPage = z.object({
  url: z.string().url(),
  kind: PageKind,
  status: PageStatus,
  httpStatus: z.number().int().nullable(),
  title: z.string(),
  blocks: z.array(TextBlock),
  links: z.array(PageLink),
  images: z.array(PageImage),
  jsonld: z.array(z.record(z.unknown())),
  meta: z.object({ description: z.string().nullable(), ogSiteName: z.string().nullable(), ogImage: z.string().nullable() }).strict(),
}).strict()
export type CleanPage = z.infer<typeof CleanPage>

export const ImageCandidate = z.object({
  url: z.string().url(),
  host: z.string(),
  page: z.string().url(),
  alt: z.string(),
  nearestHeading: z.string().nullable(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
  bytes: z.number().int().nullable(),
  flags: z.array(z.string()),
}).strict()
export type ImageCandidate = z.infer<typeof ImageCandidate>

// ---------- stage B: facts ----------

export const Service = z.object({ name: z.string().min(1), description: z.string().optional(), url: z.string().url().optional() }).strict()
export const Review = z.object({ author: z.string().min(1), text: z.string().min(1), rating: z.number().min(1).max(5).optional() }).strict()
export const Address = z.object({ line: z.string().min(1), city: z.string().optional(), region: z.string().optional(), postcode: z.string().optional() }).strict()
export type Service = z.infer<typeof Service>
export type Review = z.infer<typeof Review>

// Raw model output, before the validator. Every item needs a verbatim quote.
export const Extraction = z.object({
  services: z.array(quoted(Service)),
  areas: z.array(quoted(z.string().min(1))),
  hours: z.array(quoted(z.string().min(1))),
  reviews: z.array(quoted(Review)),
  tagline: quoted(z.string().min(1)).optional(),
  license: quoted(z.string().min(1)).optional(),
}).strict()
export type Extraction = z.infer<typeof Extraction>

// Second reading of the site (pitch/highlights): what a visitor decides on. Every item carries its quote.
const Person = z.object({ name: z.string().min(1), role: z.string().min(1) }).strict()
export const HighlightsRaw = z.object({
  brandName: quoted(z.string().min(1)).optional(),
  founded: quoted(z.string().min(4)).optional(),
  credentials: z.array(quoted(z.string().min(1))),
  team: z.array(quoted(Person)),
  offers: z.array(quoted(z.string().min(1))),
  differentiators: z.array(quoted(z.string().min(1))),
}).strict()
export type HighlightsRaw = z.infer<typeof HighlightsRaw>
export const Highlights = z.object({
  brandName: sourced(z.string().min(1)).nullable(),
  founded: sourced(z.number().int()).nullable(),
  credentials: z.array(sourced(z.string().min(1))),
  team: z.array(sourced(Person)),
  offers: z.array(sourced(z.string().min(1))),
  differentiators: z.array(sourced(z.string().min(1))),
}).strict()
export type Highlights = z.infer<typeof Highlights>

export const PhotoKind = z.enum(['own-work', 'team', 'premises', 'vehicle', 'stock', 'ad', 'logo', 'graphic'])
export const PhotoVerdict = z.object({
  url: z.string().url(),
  kind: PhotoKind,
  heroSuitable: z.boolean(),
  focal: z.object({ x: z.enum(['left', 'center', 'right']), y: z.enum(['top', 'middle', 'bottom']) }).strict(),
  alt: z.string(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
  reason: z.string(),
  // Dominant colours (hex) as the classifier sees them; optional so older verdicts still parse.
  colors: z.array(z.string().regex(/^#[0-9a-fA-F]{6}$/)).max(4).optional(),
}).strict()
export type PhotoVerdict = z.infer<typeof PhotoVerdict>

export const Conflict = z.object({
  field: z.string(),
  chosen: z.string(),
  rejected: z.array(z.object({ value: z.string(), source: SourceKind }).strict()),
  reason: z.string(),
}).strict()
export type Conflict = z.infer<typeof Conflict>

export const Facts = z.object({
  business: z.object({ name: sourced(z.string().min(1)), trade: z.string(), city: z.string(), domain: z.string(), url: z.string().url() }).strict(),
  phone: sourced(z.string().min(7)).nullable(),
  otherPhones: z.array(sourced(z.string())),
  email: sourced(z.string()).nullable(),
  address: sourced(Address).nullable(),
  hours: z.array(sourced(z.string())),
  rating: sourced(z.number().min(0).max(5)).nullable(),
  reviewCount: sourced(z.number().int().nonnegative()).nullable(),
  reviews: z.array(sourced(Review)),
  services: z.array(sourced(Service)),
  areas: z.array(sourced(z.string())),
  socials: z.array(sourced(z.string().url())),
  tagline: sourced(z.string()).nullable(),
  license: sourced(z.string()).nullable(),
  photos: z.object({ hero: PhotoVerdict.nullable(), supporting: z.array(PhotoVerdict).max(5) }).strict(),
  conflicts: z.array(Conflict),
  unknowns: z.array(z.string()),
  highlights: Highlights.optional(),
}).strict()
export type Facts = z.infer<typeof Facts>

// ---------- stage C: design ----------

export const Tier = z.enum(['A', 'B', 'C'])
export type Tier = z.infer<typeof Tier>

export const LedgerRowSchema = z.object({
  id: z.number().int(),
  finding: z.string(),
  evidence: z.string(),
  scope: z.enum(['On-page', 'Site-level', 'Off-page']),
  fix: z.string(),
  where: z.string(),
}).strict()
// Compile-time guard: the schema must stay assignable to the report's LedgerRow.
export const _ledgerCheck: (r: z.infer<typeof LedgerRowSchema>) => LedgerRow = (r) => r

export const Teardown = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string(),
  url: z.string().url(),
  screenshot: z.string(),
  capturedAt: z.string(),
  trades: z.array(z.string()),
  moods: z.array(z.string()),
  needsPhotos: z.boolean(),
  usesDefaultSkeleton: z.boolean(),
  grid: z.object({ columns: z.number().int(), maxWidth: z.number(), margin: z.number(), gutter: z.number() }).strict(),
  type: z.object({ families: z.array(z.string()).min(1).max(2), sizes: z.array(z.number()).min(3).max(9), ratio: z.number(), weights: z.array(z.number().int()) }).strict(),
  palette: z.array(z.object({ role: z.string(), hex: z.string().regex(/^#[0-9a-fA-F]{6}$/), share: z.number().min(0).max(1) }).strict()),
  radius: z.record(z.number()),
  sectionPadding: z.array(z.number()).min(1).max(3),
  hero: z.object({ pattern: z.string(), notes: z.string() }).strict(),
  photography: z.string(),
  rhythm: z.string(),
  navigation: z.string(),
  signatureInteraction: z.string(),
  detail: z.string(),
  whyExpensive: z.string(),
  // Library bookkeeping. Hand teardowns omit both; code-derived ones carry them.
  source: z.enum(['hand', 'auto']).optional(),
  prior: z.number().min(0).max(30).optional(),
}).strict()
export type Teardown = z.infer<typeof Teardown>

const Hex = z.string().regex(/^#[0-9a-fA-F]{6}$/)
const Scheme = z.object({ bg: Hex, surface: Hex, text: Hex, muted: Hex, accent: Hex, onAccent: Hex, border: Hex }).strict()

// Constraints are fixed by the kit (kitLint); values come from the teardown.
export const DesignSystem = z.object({
  referenceId: z.string(),
  families: z.array(z.string()).min(1).max(2),
  sizes: z.array(z.number()).min(3).max(7),
  sectionPadding: z.array(z.number()).min(1).max(3),
  textEdge: z.number(),
  // Optional so systems built before the page margin and gutter were recorded still parse.
  pageMargin: z.number().optional(),
  gutter: z.number().optional(),
  maxWidth: z.number(),
  radius: z.record(z.number()),
  light: Scheme,
  dark: Scheme,
  contrast: z.array(z.object({ pair: z.string(), ratio: z.number() }).strict()),
}).strict()
export type DesignSystem = z.infer<typeof DesignSystem>

export const SectionKind = z.enum(['header', 'hero', 'proof', 'services', 'reviews', 'areas', 'about', 'gallery', 'contact', 'faq', 'footer'])
export const SectionMapRow = z.object({
  id: z.string(),
  kind: SectionKind,
  referenceId: z.string(),
  referenceMove: z.string().min(1),
  ledgerRows: z.array(z.number().int()),
  facts: z.array(z.string()).min(1),
  interaction: z.string().optional(),
  // Concrete layout of this section: columns, alignment, density, what sits where. Optional for older briefs.
  layout: z.string().optional(),
  // Band density: 'tight' takes --pad-3 (the dense band between two airy ones). Optional; omitted means normal.
  padding: z.enum(['airy', 'normal', 'tight']).optional(),
  // Photos assigned to this section by the concept brief (urls from Facts); omitted means the builder chooses.
  photoUrls: z.array(z.string().url()).optional(),
}).strict()
export type SectionMapRow = z.infer<typeof SectionMapRow>

export const DesignBrief = z.object({
  tier: Tier,
  references: z.array(z.object({ id: z.string(), why: z.string(), outsideTrade: z.boolean() }).strict()).min(1).max(2),
  lead: z.string(),
  heroPattern: z.string(),
  fontPair: z.array(z.string()).min(1).max(2),
  paletteNote: z.string(),
  sections: z.array(SectionMapRow).min(3),
  spectacle: z.string().nullable(),
  // Optional art-direction fields so each page is composed, not assembled.
  heroArchetype: z.string().optional(),
  rhythm: z.string().optional(),
  accentHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
}).strict()
export type DesignBrief = z.infer<typeof DesignBrief>

// ---------- measuring and audit ----------

export const EvalFailure = z.object({
  check: z.string(),
  severity: z.enum(['block', 'warn']),
  round: z.number().int().min(0),
  width: z.number().int().optional(),
  scheme: z.enum(['light', 'dark']).optional(),
  selector: z.string().optional(),
  message: z.string(),
}).strict()
export type EvalFailure = z.infer<typeof EvalFailure>

export const TrailEntry = z.object({
  stage: z.string(),
  at: z.string(),
  kind: z.enum(['decision', 'drop', 'conflict', 'obstacle', 'floor', 'round']),
  message: z.string(),
  data: z.record(z.unknown()).optional(),
}).strict()
export type TrailEntry = z.infer<typeof TrailEntry>

// What the design half receives.
export const DesignInput = z.object({
  facts: Facts,
  ledger: z.array(LedgerRowSchema),
  protect: z.array(z.string()),
}).strict()
export type DesignInput = z.infer<typeof DesignInput>
