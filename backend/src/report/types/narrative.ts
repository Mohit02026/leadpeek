import { z } from 'zod'
import { LocationId, Slug, text } from './common'
import { DEFECT_KEYS } from './website'

// Every text slot the AI narrative fills, each with a max length. Numbers and
// names in a slot must equal fields in ReportData (the R2.1 validator checks
// that). Headlines are stored in sentence case; the renderer sets the capitals.

const Headline = text(80)

const defectText = z.object({ eyebrow: text(40), title: text(70), body: text(320) }).strict()
// Text for the profile-vs-site findings (page 9 rows). One set per finding kind; optional so reports made before these kinds still parse.
const profileCheck = z.object({ headline: text(60), body: text(160), fix: text(120) }).strict()

const defects = Object.fromEntries(DEFECT_KEYS.map(k => [k, defectText])) as Record<(typeof DEFECT_KEYS)[number], typeof defectText>

export const Narrative = z.object({
  cover: z.object({ headline: text(50), accent: text(50), intro: text(420) }).strict(),
  summary: z.object({
    headline: Headline,
    doorsText: text(170),
    cityText: text(210),
    aiText: text(210),
    fixTitle: text(90),
    fixBody: text(520),
    working: text(440),
    notWorking: text(440),
  }).strict(),
  standing: z.object({ headline: Headline, callout: text(380) }).strict(),
  grids: z.object({
    headline: Headline,
    captions: z.array(z.object({ locationId: LocationId, text: text(230) }).strict()).max(4),
    closing: text(440),
  }).strict(),
  otherNames: z.object({
    headline: Headline,
    intro: text(320),
    cards: z.array(z.object({ id: Slug, text: text(280) }).strict()).max(6),
    whyHeadline: text(120),
    whyBody: text(440),
  }).strict(),
  profiles: z.object({ headline: Headline, intro: text(280), yourProfiles: text(340), whatWeWouldDo: text(340) }).strict(),
  backlinks: z.object({
    headline: Headline,
    authorityText: text(230),
    lookalikeText: text(230),
    whatYouHave: text(300),
    whatsNext: text(280),
  }).strict(),
  aiCheck: z.object({
    headline: Headline,
    intro: text(260),
    verdicts: z.array(z.object({ questionId: Slug, assistant: text(30), text: text(60) }).strict()).max(8),
    focusSummary: text(340),
    whyTitle: text(50),
    whyBody: text(340),
  }).strict(),
  website: z.object({ headline: Headline, intro: text(280), defects: z.object(defects).strict() }).strict(),
  plan: z.object({
    headline: Headline,
    intro: text(240),
    steps: z.array(z.object({ key: Slug, title: text(60), detail: text(260) }).strict()).max(7),
    protect: text(320),
  }).strict(),
  measurements: z.object({ riskTitle: text(60), riskText: text(200), needsFromYou: text(320) }).strict(),
  nextStep: z.object({ headline: text(50), accent: text(50), body: text(380) }).strict(),
  profileChecks: z.object({ siteMismatch: profileCheck.optional(), siteHours: profileCheck.optional() }).strict().optional(),
}).strict()
export type Narrative = z.infer<typeof Narrative>
