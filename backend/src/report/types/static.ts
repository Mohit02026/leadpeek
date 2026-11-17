import { z } from 'zod'
import { Slug } from './common'

// Exchange Four's own supplied content. Not measured, not written by the AI,
// the same for every client. Kept apart so nothing here can be mistaken for a
// number the run measured. Wording that carries client data (the "risks your
// clinics" tile, "what we need from you") is a narrative slot instead.

const Block = z.object({ title: z.string().min(1), text: z.string().min(1) }).strict()

const CaseStudy = z.object({
  id: Slug,
  client: z.string().min(1),
  category: z.string().min(1),
  stat: z.string().min(1),
  text: z.string().min(1),
}).strict()

export const StaticContent = z.object({
  brand: z.object({
    name: z.string().min(1),
    domain: z.string().min(1),
    logoPath: z.string().min(1).nullable(),
    footerLine: z.string().min(1),
  }).strict(),
  howYouKnow: z.object({ headline: z.string().min(1), intro: z.string().min(1), disclaimer: z.string().min(1) }).strict(),
  howWeWork: z.array(Block).max(4),
  proof: z.object({
    headline: z.string().min(1),
    intro: z.string().min(1),
    source: z.string().min(1),
    caseStudies: z.array(CaseStudy).length(6),
    quote: z.object({ text: z.string().min(1), attribution: z.string().min(1) }).strict(),
  }).strict(),
  contact: z.array(Block).length(3),
}).strict()
export type StaticContent = z.infer<typeof StaticContent>
