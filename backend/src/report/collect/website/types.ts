import type { z } from 'zod'
import type { HomepageFacts, Website } from '../../types'

// Internal shapes shared by the website collector's modules. The report-facing
// shapes come from the contract (types/website.ts) and are only re-derived here.

type WebsiteOk = Extract<z.infer<typeof Website>, { status: 'ok' }>
export type Defects = WebsiteOk['defects']
export type Evidence<K extends keyof Defects> = NonNullable<Defects[K]['evidence']>

// A defect before the assembler stamps its provenance.
export interface Outcome<E> {
  status: 'found' | 'clear' | 'unchecked'
  evidence: E | null
  note: string | null
}

export const unchecked = <E>(note: string): Outcome<E> => ({ status: 'unchecked', evidence: null, note })
export const clear = <E>(evidence: E | null = null): Outcome<E> => ({ status: 'clear', evidence, note: null })
export const found = <E>(evidence: E, note: string | null = null): Outcome<E> => ({ status: 'found', evidence, note })

export interface PageLink { href: string; text: string }

export interface PageFacts {
  url: string
  path: string
  title: string
  status: 'ok' | 'blocked' | 'needs-js' | 'error'
  httpStatus: number | null
  // The sitemap URL answered with a redirect to another page: not a page of its own.
  redirected: boolean
  words: number
  bodyHash: string | null
  headings: string[]
  // Heading levels (1-6) in document order, repeats kept. Readable pages only (see headingLevelsIn).
  headingLevels?: number[]
  // The page's meta description, capped at 400 characters. Readable pages only (see metaDescriptionIn).
  metaDescription?: string
  phones: string[]
  schemaTypes: string[]
  localBusinessTypes: string[]
  links: PageLink[]
  // The fetch was cut at the byte cap: a thing missing from this page (schema, phone) may only be missing from the part read.
  truncated?: boolean
  // Sketch of the body text for telling near-identical pages apart (see duplicates).
  bodySketch?: number[]
  // Homepage only, and only when the page read cleanly (see homepageFacts).
  home?: HomepageFacts
}

// A page that was read well enough to judge its content.
export const isReadable = (p: PageFacts): boolean => p.status === 'ok' || p.status === 'needs-js'

export interface LocationRef {
  id: string
  city: string
  region: string | null
  phone: string | null
  // false for a location with no Google profile: nothing links to its page, so the homepage is never taken for it.
  hasProfile?: boolean
}

export type LocationPages = Map<string, PageFacts | null>

export interface LinkResult {
  url: string
  finalUrl: string | null
  httpStatus: number | null
  // The line the page (or Chrome) printed when the link failed; null when it loaded cleanly.
  errorText: string | null
  // True when the page could not be judged (bot wall, timeout): neither clear nor broken.
  inconclusive: boolean
  // Set when a plain HTTP request judged the link, not a browser: the report must not say a browser opened it.
  viaFetch?: boolean
}

export type LinkOpener = (urls: string[]) => Promise<LinkResult[]>
