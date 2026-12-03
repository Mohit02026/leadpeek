import { z } from 'zod'
import { Count, IsoDate, LocationId, Provenance, measured, section } from './common'

// Page 9: whole-sitemap crawl and six named defect checks.
// Each defect is found, clear or unchecked. 'found' needs evidence; 'unchecked' needs a note.

const Status = z.enum(['found', 'clear', 'unchecked'])

const defect = <E extends z.ZodTypeAny>(evidence: E) =>
  z.object({
    status: Status,
    evidence: evidence.nullable(),
    note: z.string().min(1).nullable(),
    source: Provenance.nullable(),
  }).strict().superRefine((d, ctx) => {
    const add = (message: string): void => { ctx.addIssue({ code: z.ZodIssueCode.custom, message }) }
    if (d.status === 'found' && (d.evidence === null || d.source === null)) add('a found defect needs evidence and a source')
    if (d.status === 'clear' && d.source === null) add('a clear defect needs the source that checked it')
    if (d.status === 'unchecked' && d.note === null) add('an unchecked defect needs a note saying why')
  })

const LocationPage = z.object({
  locationId: LocationId,
  url: z.string().nullable(),
  phonesShown: z.array(z.string()).max(6),
  showsProfilePhone: z.boolean(),
}).strict()

const LocalPhone = z.object({
  sitePhone: z.string().nullable(),
  profilePhones: z.array(z.string()).max(4),
  locationPages: z.array(LocationPage).max(4),
  pagesWithLocalPhones: Count,
  pagesChecked: Count,
}).strict()

const DuplicatePages = z.object({
  treatmentsWithDuplicates: Count,
  locationId: LocationId.nullable(),
  example: z.object({ paths: z.array(z.string()).min(2).max(4), identicalText: z.boolean() }).strict().nullable(),
}).strict()

const ThinLocationPage = z.object({
  locationId: LocationId,
  words: Count,
  onlyHeading: z.string().nullable(),
  othersAbove: z.object({ words: Count, locationIds: z.array(LocationId).max(3) }).strict().nullable(),
}).strict()

const MissingSchema = z.object({
  pagesWithLocalBusiness: Count,
  pagesWithLocalBusinessKind: z.string().nullable(),
  locationPagesWithSchema: Count,
  locationPagesChecked: Count,
}).strict()

const TestPage = z.object({ path: z.string().min(1), kind: z.enum(['test', 'homepage-copy', 'typo']) }).strict()

const TestPages = z.object({
  items: z.array(TestPage).max(30),
  thankYouCount: Count,
  thankYouPaths: z.array(z.string()).nullable(),
}).strict()

const BrokenBooking = z.object({
  foundOnPath: z.string().min(1),
  linkPath: z.string().min(1),
  forwardsTo: z.string().nullable(),
  errorText: z.string().min(1),
  openedInBrowser: z.boolean(),
}).strict()

// The OpenSEO site audit used as a second source for page 9 (never for phones, schema, duplicates or booking:
// the audit holds no body text). Present only for an audit that read the site (5 pages or more, some fetched
// ok); a failed audit is reported in meta.caveats, never as a clean result.
const AuditIssues = measured({ critical: Count, warning: Count, notice: Count })

// One kind of on-page problem the audit found (for example "Multiple H1 headings"), with the audit's own total of pages it affects,
// up to three example URLs, and the audit's fix guidance. Optional: reports made before this field exist do not carry it.
const AuditIssueType = z.object({
  type: z.string().min(1).max(60),
  title: z.string().min(1).max(120),
  severity: z.enum(['critical', 'warning', 'notice']),
  pages: Count,
  examples: z.array(z.string().min(1).max(300)).max(3),
  fix: z.string().min(1).max(400).nullable(),
}).strict()
export type AuditIssueType = z.infer<typeof AuditIssueType>

export const SiteAudit = measured({
  auditId: z.string().min(1),
  url: z.string().min(1),
  // Calendar date the audit finished (YYYY-MM-DD).
  auditedOn: IsoDate,
  // true: an earlier audit read as is (no new audit run); false: run for this report.
  reused: z.boolean(),
  // 'crawl': built from our own crawl of the site because OpenSEO's audit crawler was blocked; absent: the OpenSEO audit itself.
  via: z.literal('crawl').optional(),
  pages: Count,
  // Issue entries get_audit_issues returned per severity (the audit's "info" is called notice here); null when the response could not be read.
  issues: AuditIssues.nullable(),
  // The issues grouped by type, worst first; absent when the audit's summary could not be read.
  types: z.array(AuditIssueType).max(40).optional(),
  // Of the audit pages flagged as listed in the sitemap: HTTP 400 and up, and answered 2xx but not indexable.
  inSitemap: z.object({ pages: Count, httpErrors: Count, notIndexable: Count }).strict(),
})
export type SiteAudit = z.infer<typeof SiteAudit>

export const DEFECT_KEYS =['localPhone', 'duplicatePages', 'thinLocationPage', 'missingSchema', 'testPages', 'brokenBooking'] as const
export type DefectKey = (typeof DEFECT_KEYS)[number]

// When the site has no booking link, the report does not mention bookings at all: that defect is
// not applicable, not "not checked". The collector writes this exact note for that case.
export const NO_BOOKING_LINK_NOTE = 'No booking, schedule or appointment link was found on the fetched pages.'

export function applicableDefectKeys(defects: { brokenBooking: { status: string; note?: string | null } }): readonly DefectKey[] {
  const b = defects.brokenBooking
  return b.status === 'unchecked' && b.note === NO_BOOKING_LINK_NOTE ? DEFECT_KEYS.filter(k => k !== 'brokenBooking') : DEFECT_KEYS
}

// What only the homepage can show: the business's own JSON-LD, the start of its visible text, years it prints and template
// filler left in the copy. A field is undefined when it could not be read (unchecked), never a guess.
const HomepageAddress = z.object({
  street: z.string().nullable(),
  locality: z.string().nullable(),
  region: z.string().nullable(),
  postal: z.string().nullable(),
}).strict()

export const HomepageFacts = z.object({
  address: HomepageAddress.nullable().optional(),
  // Further addresses the homepage lists (JSON-LD array or text); any one matching the profile counts as a match.
  addresses: z.array(HomepageAddress).max(5).optional(),
  telephone: z.string().nullable().optional(),
  geo: z.object({ latitude: z.number(), longitude: z.number() }).strict().nullable().optional(),
  hours: z.object({ present: z.boolean(), raw: z.array(z.string().max(160)).max(10) }).strict().optional(),
  textExcerpt: z.string().max(800).optional(),
  years: z.array(z.number().int().min(2000).max(2099)).max(20).optional(),
  placeholders: z.array(z.string().max(60)).max(10).optional(),
}).strict()
export type HomepageFacts = z.infer<typeof HomepageFacts>

export const Website = section({
  sitemap: measured({
    urlsInSitemap: Count,
    // False when the pages were read by the hosted crawler, which does not report the sitemap's size: urlsInSitemap then repeats the
    // pages read, and the pages say "we read N pages of your site" instead of "N of M in your sitemap".
    sitemapSizeKnown: z.boolean().optional(),
    pagesFetched: Count,
    crawlDelayRespected: z.boolean(),
    // Set when the crawl stopped early (wall, 429, time budget): the page says 'stopped at N of M'.
    stoppedEarly: z.object({ reason: z.string().min(1) }).strict().optional(),
    // The word range most treatment pages fall in.
    treatmentPageWords: z.object({ min: Count, max: Count }).strict().nullable(),
    audit: SiteAudit.optional(),
  }),
  defects: z.object({
    localPhone: defect(LocalPhone),
    duplicatePages: defect(DuplicatePages),
    thinLocationPage: defect(ThinLocationPage),
    missingSchema: defect(MissingSchema),
    testPages: defect(TestPages),
    brokenBooking: defect(BrokenBooking),
  }).strict(),
  homepage: HomepageFacts.optional(),
})
